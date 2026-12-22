variable "aws_region"{
    description = "AWS region where resources will be provisioned"
    default="ap-southeast-2"
}

variable "ami_id" {
     description = "AMI ID for the EC2 instance"
     default     = "ami-051e7e5ff9c53105f"
}

variable "instance_type" {
  description = "Instance type for the EC2 instance"
  default="c7i-flex.large"
}

variable "my_environment" {
  description = "Instance type for the EC2 instance"
  default     = "dev"
}


